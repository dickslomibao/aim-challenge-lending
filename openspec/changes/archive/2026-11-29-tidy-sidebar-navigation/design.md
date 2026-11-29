## Context
`src/config/navigation.ts` lists groups > sections > items and shortcuts; `NavMain` and
`NavShortcuts` render them all. The session (`useSession()`) carries the user's permissions.
Each page already checks its permission and shows a no-access message.

## Goals / Non-Goals
- Goal: each user sees only links they can use; remove the two links without a page.
- Non-goal: changing any page's or API's access; new screens.

## Decisions
### 1. A permission per item, in the config
`NavItem` and `NavShortcut` gain `permission: PermissionKey` (typed string literal of the keys
used in the nav). The item's permission is the one its page checks before loading data
(`can(session, ...)` in `page.tsx`), so a shown link never lands on "no access".
Shortcuts use the permission of the action they start (create, review, approve).

### 2. Filter in one helper
`visibleNavigation(permissions)` and `visibleShortcuts(permissions)` in `navigation.ts` return
the filtered tree: items the user may see, sections with at least one item, groups with at least
one section. `NavMain` / `NavShortcuts` call them with `useSession()?.permissions ?? []`.
Pure functions, unit-tested per seeded role.

### 3. Remove, not hide
The `approvalMatrix` and `tenantSettings` items and their `nav.items.*` labels are deleted.

## Risks / Trade-offs
- [A page later checks a different permission] → the config comment names the rule (same key as
  the page); the unit test lists each role's links so a drift shows up in review.

## Migration Plan
None.

## Open Questions
None.
