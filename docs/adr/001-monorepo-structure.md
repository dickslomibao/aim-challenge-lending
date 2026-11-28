# ADR-001: Monorepo structure and UI library

Status: Accepted (2026-11-28)

## Context
The challenge requires the reference stack from the participant guide (Workflow
Port Kit): pnpm workspaces, Turborepo, NestJS API, Next.js web apps, shadcn/ui.
Scope is a staff-only web app for one bank. PRD 5.1: "Bank staff use one
application with one shell; configuration is a section of the same navigation,
not a separate admin app." The WhiteBank platform console is Phase 2.

## Decision
- R1: Runnable apps live in `apps/` (`api`, `backoffice`); shared code lives in `packages/`.
- R1a: Every bank role, including tenant admin, uses `backoffice`. Configuration (users and
  roles, approval matrix, tenant settings) is a section of it under `src/app/(shell)/configuration/`.
  No separate admin app. The UI only hides; the API enforces every access rule.
- R2: Packages never import from `apps/*`. `core` and `contracts` import no other workspace package.
- R3: Feature modules and migrations live in `packages/base`, not in `apps/api`.
- R4: Every external system (bureau, core banking, e-sign) is reached through an interface in
  `packages/contracts`; adapters, simulated or real, live in `apps/api/src/adapters/`.
- R5: shadcn/ui (Radix) is the only UI component library. Shared components live in
  `packages/ui` and are added with the shadcn CLI.
- R6: Specs are flat: `openspec/specs/<capability>/spec.md`.

## Consequences
Easier: one install, one CI, shared types between API and UI, clear place for
simulated services. Harder: packages must be built before apps (Turborepo
handles order); the kit's customer `web` and `admin` apps are not created:
borrower channels are out of scope and the PRD puts configuration inside the
staff app.
