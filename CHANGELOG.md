# Changelog

## 1.1.0 — 2026-12-19

### Shared tasks and approvals

- Assign several teammates to a task, add a voice note, and keep the task history together as work changes hands.
- Move cards forward or back on the board. A tech lead, project manager, or senior manager can approve a task in **Pending review** and later choose **Mark done** in **Complete**.
- Reviewed tasks stay visible until final approval. **Completed tasks** lists finished work with the most recent completions first.

### Planning and reporting

- Switch between board, list, and graph views. Filter the same project tasks across views and open task rewards from the board header.
- Switch from **My work** to **Management overview** to check workload, activity, and outstanding reviews across managed projects.
- Use the floating create button above mobile navigation. Schedule work with shared date and time controls and review mixed Persian and English text.

### Loading and offline use

- Dashboard and board pages render the first visible tasks on the server. Additional views and controls load as needed.
- The PWA includes local fonts and offline branding. Previously loaded work remains readable in an open session while disconnected.

### Upgrading from 1.0.0

Back up the database and export project memberships before applying the nine new migrations. Rehearse the upgrade in staging. The collaboration and role migrations can change existing memberships for application administrators. Compare project roles with the export before opening access.

Run `npm run db:migrate` against the intended database before deploying the new build. Verify the private `task-attachments` bucket accepts audio uploads. See the [deployment guide](docs/DEVELOPMENT.md#deployment) for configuration and checks.

## 1.0.0 — 2026-09-28

### Added

- Task difficulty from 1 to 5, with accessible controls and compact visual indicators.
- Project reward groups with a total toman amount, a deadline, multi-task selection,
  admin approval, cancellation and transactional concurrency protection.

### Improved

- Desktop dashboard sizing, including smaller laptop viewports.
- Mobile navigation, week controls, task cards, project headers and member controls.
- shadcn calendar/popover date controls and separate reward deadline time selection.
- More informative Kanban cards and compact project progress summaries.
- Minimal notification rows and accurate unread totals.
- On-demand task editor loading, deferred archive queries and reduced-motion-aware animation.

### Fixed

- Stale dashboard/project/history data after task restoration.
- Invalid empty filter options, cleared-date form crashes, and cross-platform migration checksums.
- Full-width mobile Archive action and task DTO cache compatibility.
- Existing shell hydration, offline mutation rejection, dialog and combobox fixes
  are included in this release.

See [the release review](docs/release-v1-review.md) for behavior, verification scope
and migration requirements.
