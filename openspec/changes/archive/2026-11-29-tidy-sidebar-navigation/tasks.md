# Tasks

## 1. Navigation
- [x] 1.1 Remove the Approval matrix and Tenant settings items and their labels; add a permission to every item and shortcut; `visibleNavigation` / `visibleShortcuts` helpers (design 1-3). Verify: unit tests "Loan officer", "Tenant admin", "Operations staff", "Link permissions" (every link and shortcut), "Configuration links", "Approver shortcuts", "No shortcuts".
- [x] 1.2 `NavMain` and `NavShortcuts` render the filtered navigation from the session. Verify: component tests: Paolo sees no Administration group; Leo opens Configuration and sees its four links, without Approval matrix or Tenant settings and no shortcuts group; existing nav tests still pass.

## 2. Verification and docs
- [x] 2.1 AGENTS.md "Sidebar sections and items" notes the permission per item. Verify: text matches the code.
- [x] 2.2 Full checks: backoffice lint, `tsc --noEmit`, `vitest run`, `openspec validate tidy-sidebar-navigation`. Verify: all green.
