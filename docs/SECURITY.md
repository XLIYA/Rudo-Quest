# Security

Supabase Auth sessions use HTTP-only SSR cookies. Client-provided user IDs are ignored for authorization. The server resolves identity through Supabase on every protected request.

State-changing API routes verify same-origin requests, validate inputs with Zod, enforce project/task permissions server-side, and never return raw database errors. API failures use the standard `{ error, requestId }` envelope.

Rate limiting uses Upstash Redis in production and a bounded local fallback in development. Production without Upstash returns `INTEGRATION_NOT_CONFIGURED` instead of silently allowing unlimited sensitive traffic.

Secrets are server-only. The Supabase service role key, GitHub private key, GitHub installation tokens, VAPID private key, Cron secret, and Upstash token are never exposed to the browser.

Content Security Policy with per-request script/style nonces, frame denial, nosniff, strict referrer policy, and a restrictive permissions policy are applied in `src/proxy.ts`. Scripts never permit `unsafe-inline`, and production never permits `unsafe-eval`. React's bounded progress and project-color values use the separately constrained `style-src-attr`. Stylesheets remain nonce-restricted except for Sonner's two version-pinned SHA-256 payloads, because Sonner 2.0.7 does not expose a style nonce option.

Hosted PostgreSQL connections require certificate verification. State-changing requests require a same-origin `Origin` header. Cron and GitHub webhooks use their own bearer/HMAC authentication. JSON and webhook request bodies are streamed with hard byte limits, and production rate limiting uses Upstash Redis or fails closed with `INTEGRATION_NOT_CONFIGURED`.

GitHub installation state is signed, persisted, short-lived, bound to the current Rudo user, and atomically consumed. The OAuth authorization leg stores an encrypted short-lived user token only on the server. Callback replay and installation takeover are rejected. Installation ownership is verified against GitHub's user-installations API before persistence.

Database defense in depth includes RLS on every public application table, revoked `anon`/`authenticated` table grants because browser data access goes through the server API, a non-recursive membership helper, project-owner integrity, project-member-only assignees, personal-task ownership, task completion normalization, and optimistic version increments.

## Project permissions

Creating a project enrolls only its owner. Other users must accept an invitation to join. An application grant alone never creates membership or opens a project. Removing a member revokes their project access without changing their account.

These are project roles for an active project. The project manager holds the single `OWNER` membership. Role checks run on the server.

| Role            | Scope                                                                                                                       |
| --------------- | --------------------------------------------------------------------------------------------------------------------------- |
| Viewer          | Read project details and tasks.                                                                                             |
| Member          | Create, assign, and archive tasks. Edit and move assigned work before approval.                                             |
| Tech lead       | Member capabilities plus moving unassigned work and approving both review steps.                                            |
| Admin           | Manage project settings, tasks, and member or viewer invitations and roles. This role cannot give final approval.           |
| Senior manager  | Manage project settings and tech leads, approve tasks, reopen finished work, archive the project, and delete project tasks. |
| Project manager | Manage project settings and all other project roles, approve tasks, reopen finished work, and archive the project.          |

Only tech leads, senior managers, and project managers can move project work from **Pending review** to **Complete** and then to **Done**. A task in **Complete** stays there until someone takes action. Permanent project task deletion is reserved for the senior manager among project roles.

See [role rules](../src/lib/project-roles.ts), [task policy](../src/server/policies/project-policy.ts), and [task permissions](../src/server/repositories/task-repository.ts).
