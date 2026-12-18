# Design decisions

## Plan once, share the work

The weekly planner combines personal tasks with project assignments. Multiple people can work on one task and see the same history. A project can connect to one GitHub repository.

## Keep review separate from completion

A project task can pass review while it still needs final sign-off. The **Complete** column keeps that work visible. Only **Done** records the completion timestamp. Reopening restores the previous status. Personal tasks can be completed directly. Archiving preserves a task and records `archived_at`.

## Keep one write path

Client components use TanStack Query and a typed Fetch wrapper. Next.js Route Handlers validate browser requests and return standard API envelopes. Services check permissions and run business rules. Repositories handle database access. See the [architecture guide](ARCHITECTURE.md).

## Design for mixed languages

Fixed project colors and shared controls keep the board, lists, and dashboard consistent. JetBrains Mono and Vazirmatn cover Latin and Persian text. Local fonts, automatic input direction, and isolated labels keep names, numbers, and dates legible together. Pixel lettering is reserved for selected headings.
