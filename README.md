# Rudo Quest

A focused, mobile-first project and task management PWA. Rudo Quest is intentionally smaller than Jira, ClickUp, Notion, or GitHub: it centers on fast task capture, weekly planning, single-assignee ownership, project membership with a clear role matrix, push notifications, and one GitHub repository connection per project.

## Table of Contents

- [Features](#features)
- [Tech Stack](#tech-stack)
- [Architecture](#architecture)
- [Project Structure](#project-structure)
- [Getting Started](#getting-started)
- [Environment Variables](#environment-variables)
- [Available Scripts](#available-scripts)
- [Database & Migrations](#database--migrations)
- [Testing](#testing)
- [Security Model](#security-model)
- [PWA & Offline Behavior](#pwa--offline-behavior)
- [Push Notifications](#push-notifications)
- [GitHub App Integration](#github-app-integration)
- [CI](#ci)
- [Deployment](#deployment)
- [Design Decisions](#design-decisions)
- [Documentation](#documentation)

## Features

- **Projects & membership** — projects with fixed color/icon keys, six roles (Project manager, Senior manager, Admin, Tech lead, Member, Viewer), invitations with expiry, and an enforced one-owner-per-project invariant.
- **Tasks** — statuses `TODO`, `IN_PROGRESS`, `PENDING_REVIEW`, `COMPLETE`, and `DONE`; task types (`TASK`, `STORY`, `FEATURE`, `BUG`, `TEST`); priorities; subtasks under Stories; file and link attachments; optimistic concurrency via a `version` column.
- **Navigation & task access** — a global topbar holds profile and notifications; the collapsible task sidebar lists all incomplete tasks assigned to the current user with project context. Mobile keeps touch-friendly bottom navigation and a task drawer.
- **Project task history** — project boards keep active work in context and expose completed, missed, and archived tasks in dedicated sections without duplicating task records.
- **Typography & direction** — JetBrains Mono is the Latin default, Vazirmatn supplies Persian glyphs automatically, and shared BiDi styling isolates mixed-script text and user input.
- **Dashboard** — a viewport-contained overview with today's schedule, projects, and a 91-day activity heatmap.
- **Notifications & push** — in-app notifications, Web Push (VAPID) with per-device subscriptions, per-user timezone awareness, quiet hours, dedupe keys, and delivery retries with backoff. Scheduled work runs every 15 minutes via Supabase Cron.
- **GitHub integration** — connect one repository per project through a GitHub App with a two-leg, server-validated OAuth + installation flow. V1 stores verified installation metadata only; no issue import or two-way sync.
- **PWA & offline** — installable, with an app-shell precache, a neutral offline route, and user-scoped IndexedDB persistence for recently synchronized read data. Offline mutations are disabled rather than faked.

## Tech Stack

| Layer              | Technology                                                                                  |
| ------------------ | ------------------------------------------------------------------------------------------- |
| Framework          | [Next.js](https://nextjs.org) 16 (App Router, Route Handlers, webpack builds)               |
| UI                 | React 19, Tailwind CSS 4, Radix UI primitives, lucide-react, Sonner                         |
| Client state       | TanStack Query (the only global state; no task/project/profile stores)                      |
| Validation         | Zod (route-handler payload validation)                                                      |
| Database           | PostgreSQL (Supabase) via [Drizzle ORM](https://orm.drizzle.team)                           |
| Identity           | Supabase Auth with HTTP-only SSR cookies                                                    |
| Storage            | Private Supabase Storage bucket for profile assets (signed URLs)                            |
| Rate limiting      | Upstash Redis (production), bounded local fallback (development)                            |
| Background jobs    | Supabase Cron + Supabase Vault-stored credentials                                           |
| Push               | Web Push with VAPID keys (`web-push`)                                                       |
| Errors & telemetry | Sentry (optional), Vercel Analytics + Speed Insights                                        |
| PWA                | Serwist service worker + `next-pwa`-style manifest (`src/app/sw.ts`, `src/app/manifest.ts`) |
| Testing            | Vitest (unit + coverage thresholds), Testing Library, Playwright (E2E)                      |
| CI/CD              | GitHub Actions, Vercel                                                                      |

## Architecture

Rudo Quest uses the Next.js App Router with protected route groups under `src/app/(app)` and public auth routes under `src/app/(auth)`.

**The browser never mutates application data directly.** Client Components use TanStack Query and a typed Fetch wrapper (`src/lib/api/client.ts`). Route Handlers validate Zod payloads, resolve the authenticated Supabase user, enforce permissions, call services, and serialize a standard API envelope:

```json
{ "error": { "code": "...", "message": "..." }, "requestId": "..." }
```

The server is layered:

- **Route Handlers** (`src/app/api/**`) — validation, authorization, envelope serialization. No business logic.
- **Services** (`src/server/services`) — business rules, optimistic-concurrency checks, activity events.
- **Repositories** (`src/server/repositories`) — all database reads and writes via Drizzle.
- **Policies** (`src/server/policies`) — project authorization (the role matrix below).
- **Schema** (`src/db/schema/index.ts`) — the Drizzle runtime schema, including CHECK constraints, partial indexes, and foreign keys that mirror application rules.

Supabase is the identity and storage boundary. The server uses SSR cookies and a server-only admin client for private Storage signed URLs and profile bootstrap. Signed uploads are tracked until commit, and abandoned objects are removed by the scheduled job.

### Permission matrix

| Action                    | Owner |       Admin       | Member | Viewer |
| ------------------------- | :---: | :---------------: | :----: | :----: |
| View project              |  ✅   |        ✅         |   ✅   |   ✅   |
| Update project            |  ✅   |        ✅         |   ❌   |   ❌   |
| Archive project           |  ✅   |        ❌         |   ❌   |   ❌   |
| Invite users              |  ✅   |        ✅         |   ❌   |   ❌   |
| Remove member             |  ✅   | ✅ (except owner) |   ❌   |   ❌   |
| Change member role        |  ✅   |      Limited      |   ❌   |   ❌   |
| Create project task       |  ✅   |        ✅         |   ✅   |   ❌   |
| Edit any task             |  ✅   |        ✅         |   ❌   |   ❌   |
| Edit assigned task        |  ✅   |        ✅         |   ✅   |   ❌   |
| Assign tasks              |  ✅   |        ✅         |   ✅   |   ❌   |
| Complete assigned task    |  ✅   |        ✅         |   ✅   |   ❌   |
| Connect GitHub repository |  ✅   |        ✅         |   ❌   |   ❌   |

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
└── proxy.ts              # Middleware: CSP with per-request nonces, frame denial,
                          # same-origin enforcement, security headers
tests/
└── e2e/                  # Playwright specs (public, local-auth, authenticated, collaboration)
```

## Getting Started

### Prerequisites

- **Node.js 20+** (CI pins 20; local development on 22/24 also works)
- **npm 10+** (this repo uses npm — the `resolutions` field is not used)
- A **Supabase project** (Auth + PostgreSQL + Storage)
- Optional for full local fidelity: Upstash Redis, VAPID keys, a GitHub App, Sentry

### Install

```bash
git clone <your-repo-url> rudo-quest
cd rudo-quest
npm ci           # installs deps and runs patch-package via postinstall
```

### Configure environment

```bash
cp .env.example .env.local
```

Fill in at minimum for local development:

```bash
NEXT_PUBLIC_APP_URL=http://localhost:3000
NEXT_PUBLIC_SUPABASE_URL=https://<project-ref>.supabase.co
NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=<publishable key>
SUPABASE_SECRET_KEY=<secret key>
DATABASE_URL=<postgres connection string>
```

All other variables (GitHub, VAPID, Upstash, cron, Sentry) are optional locally; the app degrades gracefully and returns `INTEGRATION_NOT_CONFIGURED` for unconfigured integrations instead of misbehaving. See [Environment Variables](#environment-variables) for the full reference.

### Set up the database

```bash
npm run dev:setup    # applies migrations, then seeds development data
```

The seed script creates a development admin account (configure via `SEED_ADMIN_*` variables) and can create the private `profile-assets` Storage bucket.

### Run

```bash
npm run dev          # http://localhost:3000
```

## Environment Variables

Variables with the `NEXT_PUBLIC_` prefix are public and bundled into client JavaScript. **Every other variable is server-only** and must never be exposed to the browser.

| Variable                                                                                                                                  | Scope       |         Required         | Purpose                                                                                                 |
| ----------------------------------------------------------------------------------------------------------------------------------------- | ----------- | :----------------------: | ------------------------------------------------------------------------------------------------------- |
| `NEXT_PUBLIC_APP_URL`                                                                                                                     | Public      |            ✅            | Canonical production URL (no trailing slash)                                                            |
| `NEXT_PUBLIC_SUPABASE_URL`                                                                                                                | Public      |            ✅            | Supabase project URL                                                                                    |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`                                                                                                    | Public      |            ✅            | Supabase publishable key (`NEXT_PUBLIC_SUPABASE_ANON_KEY` is the legacy fallback)                       |
| `SUPABASE_SECRET_KEY`                                                                                                                     | Server-only |            ✅            | Supabase secret key (`SUPABASE_SERVICE_ROLE_KEY` is the legacy fallback). Bypasses RLS — never expose   |
| `DATABASE_URL`                                                                                                                            | Server-only |            ✅            | PostgreSQL connection string (pooled/serverless string recommended, SSL enabled)                        |
| `GITHUB_APP_ID`, `GITHUB_APP_SLUG`, `GITHUB_APP_CLIENT_ID`, `GITHUB_APP_CLIENT_SECRET`, `GITHUB_APP_PRIVATE_KEY`, `GITHUB_WEBHOOK_SECRET` | Server-only | GitHub integration only  | GitHub App credentials (see [docs/GITHUB_APP_SETUP.md](docs/GITHUB_APP_SETUP.md))                       |
| `GITHUB_TOKEN_ENCRYPTION_KEY`                                                                                                             | Server-only | GitHub integration only  | Dedicated key for AES-256-GCM encryption of pending GitHub user tokens (rotate = re-link installations) |
| `NEXT_PUBLIC_VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT`                                                                      | Mixed       |    Push notifications    | VAPID key pair + contact URI (`npx web-push generate-vapid-keys --json`)                                |
| `UPSTASH_REDIS_REST_URL`, `UPSTASH_REDIS_REST_TOKEN`                                                                                      | Server-only | Production rate limiting | Without them, rate-limited routes fail closed with `INTEGRATION_NOT_CONFIGURED`                         |
| `CRON_SECRET`                                                                                                                             | Server-only | Scheduled notifications  | Bearer token for `/api/cron/notifications`, stored in Supabase Vault                                    |
| `NEXT_PUBLIC_SENTRY_DSN`                                                                                                                  | Public      |         Optional         | Browser/server error reporting                                                                          |
| `SENTRY_AUTH_TOKEN`                                                                                                                       | Server-only |         Optional         | Source-map upload during production builds                                                              |
| `SEED_ADMIN_*`                                                                                                                            | Server-only |      Dev seed only       | Development admin account inputs — not used in production                                               |
| `E2E_EMAIL`, `E2E_PASSWORD`, `PLAYWRIGHT_BASE_URL`                                                                                        | Test        |       Optional E2E       | Authenticated Playwright flows / remote targets                                                         |

Full per-variable sourcing instructions, Vercel environment mapping, and safe secret-rotation procedures live in [docs/VERCEL_ENVIRONMENT.md](docs/VERCEL_ENVIRONMENT.md).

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

Spec suites:

- `app.spec.ts` — public pages smoke tests (runs on CI without any environment setup)
- `local-auth.spec.ts`, `authenticated.spec.ts`, `collaboration.spec.ts` — require local Supabase/`DATABASE_URL` (and optionally `E2E_EMAIL`/`E2E_PASSWORD`); they **self-skip** when the environment is absent, so CI only runs the public smoke suite unless credentials are provided

## Security Model

- **Sessions** — Supabase Auth via HTTP-only SSR cookies. Client-supplied user IDs are ignored for authorization; the server resolves identity on every protected request.
- **API hardening** — same-origin verification on state-changing routes, Zod validation, server-side permission checks, hard request-body byte limits, and **no raw database errors** in responses (the standard `{ error, requestId }` envelope only, with full detail preserved in server-side structured logs/Sentry).
- **Headers & CSP** — per-request script/style nonces, frame denial, nosniff, strict referrer policy, restrictive permissions policy (`src/proxy.ts`). Scripts never allow `unsafe-inline`; production never allows `unsafe-eval`.
- **Rate limiting** — Upstash Redis in production (fails closed with `INTEGRATION_NOT_CONFIGURED`); bounded local fallback in development.
- **Secrets** — service-role key, GitHub private key, VAPID private key, cron secret, and Upstash token are server-only, never bundled or logged.
- **Database defense in depth** — RLS on every public table, revoked `anon`/`authenticated` table grants (all browser data access goes through the server API), membership integrity triggers, project-owner integrity, member-only assignees, personal-task ownership, and optimistic version increments.
- **GitHub flow** — signed, short-lived, single-use installation state bound to the current user; callback replay and installation takeover are rejected; installation tokens are never stored or sent to the browser.

Details: [docs/SECURITY.md](docs/SECURITY.md).

## PWA & Offline Behavior

- Serwist service worker (`src/app/sw.ts`); the app shell and offline fallback route are precached.
- Authenticated API responses are **not** broadly cached in Cache Storage. Selected TanStack Query read data (weekly, dashboard, project, notification, profile) is persisted to IndexedDB under a **user-scoped key** (profile ID + cache version + timestamp), expiring after seven days.
- Persisted data is restored only after a successful `/api/me` bootstrap verifies the active session — a remembered user ID is never treated as authentication, including cold offline launches. Logout deletes the user-scoped cache.
- Offline V1: an open app keeps in-memory data and shows a persistent offline warning; mutations are disabled until reconnection; a cold offline navigation gets the neutral offline route. **No fake mutation success, no background mutation queue.**

Details: [docs/PWA_OFFLINE.md](docs/PWA_OFFLINE.md).

## Push Notifications

- Users opt in explicitly from Profile/Settings — the app never requests notification permission on first load.
- Subscriptions are stored per browser/device in `push_subscriptions`.
- The scheduled endpoint (`POST /api/cron/notifications`, bearer-authenticated via `CRON_SECRET`) runs every 15 minutes via Supabase Cron, evaluating each user in their own IANA timezone with quiet hours and unique dedupe keys.
- Delivery rows enforce one notification/subscription pair, track attempts with exponential backoff, and remove subscriptions that return 404/410. Assignment/invitation notifications dispatch immediately after the DB transaction commits — a failed push never rolls back the product action.

Details: [docs/PUSH_NOTIFICATIONS.md](docs/PUSH_NOTIFICATIONS.md).

## GitHub App Integration

- One repository connection per project (`project_repositories`), backed by a GitHub App installation.
- Two server-validated legs: signed state + user authorization, then App installation; the callback verifies nonce, expiry, current user, and installation ownership before atomically consuming the state.
- Server-generated app JWTs and installation tokens are short-lived and never persisted or sent to the browser.
- V1 scope: metadata read permission only; no issue import, no two-way sync.

Setup: [docs/GITHUB_APP_SETUP.md](docs/GITHUB_APP_SETUP.md).

## CI

GitHub Actions (`.github/workflows/ci.yml`) runs on every pull request and every push to `main`:

**`quality` job**

1. `npm ci`
2. `npm run lint`
3. `npm run typecheck`
4. `npm run test:coverage`
5. `npm run format` (Prettier check)
6. `npm run build`
7. `npm audit --omit=dev` — production dependency audit; known-good overrides live in `package.json` (`esbuild`, `postcss`, and `@serwist/next`'s nested `browserslist`)
8. `git diff --check` — whitespace/conflict-marker guard

**`browser` job**

1. `npm ci`
2. `npx playwright install --with-deps chromium`
3. `npx playwright test --project=chromium`

Pre-commit, Husky + lint-staged run `eslint --fix` and `prettier --write` on staged files.

## Deployment

Rudo Quest is designed for **Vercel + Supabase**:

1. Create the Supabase project and configure Auth URL/redirects; verify the private `profile-assets` Storage bucket (4 MB limit, `image/jpeg`/`png`/`webp`).
2. Add environment variables in Vercel Project Settings (Production/Preview/Development separately — see [docs/VERCEL_ENVIRONMENT.md](docs/VERCEL_ENVIRONMENT.md)).
3. Attach Upstash Redis (Vercel Marketplace integration or manual REST credentials).
4. Register the GitHub App if using the integration (callback + webhook URLs point at `/api/github/installations/callback` and `/api/webhooks/github`).
5. Generate VAPID keys and set `CRON_SECRET`.
6. Apply migrations to the production database **before** the first deployment:

   ```bash
   node --env-file=.env.production src/db/migrate.mjs
   ```

7. Store cron credentials in Supabase Vault:

   ```bash
   node --env-file=.env.production scripts/configure-supabase-cron.mjs
   ```

8. Deploy (`vercel --prod` or via Git integration) and run the post-deployment verification checklist (401s on unauthenticated `/api/me` and cron, 200 with `CRON_SECRET`, full user-flow smoke test).

Use **separate Supabase projects** (and ideally a separate GitHub App) for Development/Preview/Production so preview deployments never share production data.

## Design Decisions

Deliberate product and engineering choices (full rationale in [docs/DECISIONS.md](docs/DECISIONS.md)):

- **Intentionally small.** Capture, weekly planning, single-assignee ownership, membership, notifications, one GitHub connection — nothing more.
- **Project approvals** follow `PENDING_REVIEW` → `COMPLETE` → `DONE`. Only a Tech lead, Project manager (`OWNER`) or Senior manager can approve either step. A reviewed task stays in Complete until someone chooses **Mark done**. Only Done records the completion time, earns an eligible reward and moves the task to Completed tasks. Reopening restores the previous status. Personal tasks can be completed directly.
- **Project colors use fixed keys**, never arbitrary hex.
- **TanStack Query is the only client state** — no global task/project/profile stores.
- **Route Handlers are the single server boundary** for browser mutations, keeping validation, authorization, and envelopes in one place.
- **The 91-day heatmap layout is intentional.** JetBrains Mono and Vazirmatn are optimized and self-hosted by `next/font`; Bitcount Ink remains reserved for pixel-style product headings.

## Documentation

| Document                                                 | Contents                                                                    |
| -------------------------------------------------------- | --------------------------------------------------------------------------- |
| [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md)             | System architecture and layering                                            |
| [docs/SECURITY.md](docs/SECURITY.md)                     | Security model and permission matrix                                        |
| [docs/VERCEL_ENVIRONMENT.md](docs/VERCEL_ENVIRONMENT.md) | Full environment variable reference, Vercel/Supabase setup, secret rotation |
| [docs/GITHUB_APP_SETUP.md](docs/GITHUB_APP_SETUP.md)     | GitHub App registration and flow details                                    |
| [docs/PUSH_NOTIFICATIONS.md](docs/PUSH_NOTIFICATIONS.md) | Push/cron notification pipeline                                             |
| [docs/PWA_OFFLINE.md](docs/PWA_OFFLINE.md)               | Service worker, caching, offline semantics                                  |
| [docs/DECISIONS.md](docs/DECISIONS.md)                   | Product and engineering decision rationale                                  |

---

Private project — all rights reserved. Not licensed for external distribution.
