<p align="center">
  <a href="https://rudo-quest.vercel.app"><img src="public/icons/icon-192.png" alt="" width="68" height="68"></a>
</p>

<h1 align="center">Rudo Quest</h1>

<p align="center">
  Plan your week, share tasks with your team, and see which work still needs review.
</p>

<p align="center">
  <a href="https://rudo-quest.vercel.app"><strong>Open Rudo Quest</strong></a> ·
  <a href="#run-locally">Run locally</a> ·
  <a href="https://github.com/XLIYA/Rudo-Quest/releases/latest">Latest release</a> ·
  <a href="docs/DEVELOPMENT.md">Developer guide</a>
</p>

<p align="center">
  <a href="https://github.com/XLIYA/Rudo-Quest/actions/workflows/ci.yml"><img alt="CI on main" src="https://github.com/XLIYA/Rudo-Quest/actions/workflows/ci.yml/badge.svg?branch=main"></a>
</p>

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/images/board-dark.png">
  <img src="docs/images/board-light.png" alt="Example project board with four tasks, from writing release notes in To do to a help center update awaiting final approval in Complete." width="100%">
</picture>

## From a weekly plan to a finished task

**Start with your week.** Capture personal tasks in **My work**, schedule them in **Weekly**, and see your project assignments alongside them. Add a voice note when a written description would take longer.

**Work together.** Assign multiple people to one task. Drag cards on the board, scan the list, or open the graph to see how tasks relate. Switch to **Management overview** to check workloads, overdue tasks, and recent activity across projects you manage.

**Review before closing.** A project task moves through two approvals. A tech lead, project manager, or senior manager can approve each step.

| Stage               | What happens next                                                                 |
| ------------------- | --------------------------------------------------------------------------------- |
| To do → In progress | An assignee starts work and moves the card as work progresses.                    |
| Pending review      | A reviewer can send the task back or move it to **Complete**.                     |
| Complete            | The card stays on the board until a reviewer chooses **Mark done**.               |
| Done                | Rudo Quest records the completion time and lists the task in **Completed tasks**. |

Personal tasks can go straight to **Done**. See [project permissions](docs/SECURITY.md#project-permissions) for the full role breakdown.

## On your phone or desktop

- **Install the PWA** for quick access. If the connection drops, you can still read previously loaded work in an open session. Changes require a connection.
- **Read mixed Persian and English text** in task titles, notes, and form fields. The app uses local fonts and supports light and dark themes.
- **Choose notifications** per device and set quiet hours. Teams can also [connect a GitHub repository](docs/GITHUB_APP_SETUP.md) to a project.

## Run locally

Use **Node.js 24**, **npm**, and a dedicated development **Supabase** project with Auth, PostgreSQL, and Storage.

```bash
git clone https://github.com/XLIYA/Rudo-Quest.git
cd Rudo-Quest
npm ci
cp .env.example .env.local
```

Set `NEXT_PUBLIC_APP_URL` to `http://localhost:3000`. Fill in the following groups in `.env.local` using the [environment guide](docs/VERCEL_ENVIRONMENT.md).

| Purpose               | Variables                                                          |
| --------------------- | ------------------------------------------------------------------ |
| Supabase client       | `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` |
| Server and migrations | `SUPABASE_SECRET_KEY`, `DATABASE_URL`                              |
| Local test account    | `SEED_ADMIN_EMAIL`, `SEED_ADMIN_PASSWORD`                          |

Confirm that the database and Supabase URL point to the same **development** project. The setup command applies migrations and seeds a local test account.

```bash
npm run dev:setup
npm run dev
```

Open [localhost:3000](http://localhost:3000) and sign in with the seed credentials. Keep secrets in `.env.local` and out of Git.

## Engineering guide

Rudo Quest uses the Next.js App Router, React, TypeScript, Tailwind CSS, TanStack Query, and Drizzle ORM. Supabase provides authentication, PostgreSQL, and private storage.

| I want to…                                    | Start here                                                                                                  |
| --------------------------------------------- | ----------------------------------------------------------------------------------------------------------- |
| Run tests or deploy a build                   | [Developer guide](docs/DEVELOPMENT.md) · [Vercel setup](docs/VERCEL_ENVIRONMENT.md)                         |
| Trace a request or change a permission        | [Architecture](docs/ARCHITECTURE.md) · [Security](docs/SECURITY.md) · [Design decisions](docs/DECISIONS.md) |
| Configure reminders or check offline behavior | [Push notifications](docs/PUSH_NOTIFICATIONS.md) · [Offline behavior](docs/PWA_OFFLINE.md)                  |
| Upgrade an existing installation              | [Changelog](CHANGELOG.md) · [Database migrations](docs/DEVELOPMENT.md#database--migrations)                 |

---

All rights reserved. This project is not licensed for redistribution. See [third-party notices](THIRD_PARTY_NOTICES.md).
