## Why
The sidebar lists every link to every role. Paolo (loan officer) sees Configuration and Compliance
links whose pages only tell him he has no access; Leo (tenant admin) sees the whole Operations
group. Two links, Configuration › Approval matrix and Tenant settings, have no page at all and
lead to a 404. PRD 5.1: each role sees only its navigation groups (hiding is UX only; the API
checks every call).

## What Changes
- **Remove** Approval matrix and Tenant settings from the sidebar and their labels from the
  messages. They are not built in this release (the approval matrix is read from authority
  limits in Users and roles; tenant settings are Phase 2), so they are removed, not hidden.
- **Links by permission**: each sidebar link is shown only to users who hold the permission its
  page needs to show content (the same check the page makes). A section with no visible links is
  not shown, nor a group with no visible sections. Dashboard is always shown.
- **Shortcuts by permission**: New application needs `application.create`, My queue needs
  `referral.review`, Pending approvals needs `application.approve`.

## Capabilities

### New Capabilities
- `backoffice-navigation`: which sidebar links, sections, groups and shortcuts each user sees.

### Modified Capabilities
None.

## Impact
`apps/backoffice`: `src/config/navigation.ts` (items gain a permission; two items removed),
`src/components/nav-main.tsx` and `nav-shortcuts.tsx` (filter with the session's permissions),
`messages/en.json` (two labels removed), their tests. No API, database or permission change.

**Out of scope**: building the approval matrix or tenant settings screens; changing what any
page or API allows; per-user shortcut customisation.
