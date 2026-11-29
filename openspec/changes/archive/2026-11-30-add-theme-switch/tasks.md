# Tasks

## 1. Theme
- [x] 1.1 `next-themes` in the backoffice; `ThemeProvider` in the root layout; `ThemeToggle`; `theme.*` messages (design 1, 2). Verify: component tests "First visit follows the system", "Choosing dark", "Choosing light again".
- [x] 1.2 `AppTopBar` extracted from the shell layout with the switch; switch on the sign-in page (design 2). Verify: tests "Top bar" and "Sign-in page".
- [x] 1.3 Sidebar and sign-in surface follow the theme; avatar on the gold primary (design 3). Verify: tests "Sidebar colours" (token check: white on `:root`, ink on `.dark`, no `sidebar-ink` on `<html>`) and "Sign-in brand surface".
- [x] 1.4 One surface: page and top bar on the sidebar colour, `BrandBackdrop` glow and mark, top-bar line above the glow (design 4). Verify: manual check in both themes, expanded and collapsed.

- [x] 1.5 Breadcrumbs in the top bar (design 5). Verify: unit tests for `breadcrumbFor` (Dashboard, menu page, Details for a case and a product, outside the menu) and component tests "Menu page", "A case", "Dashboard".
- [x] 1.6 Card shadow on the hand-built card surfaces (design 6). Verify: manual check in the light theme; existing tests green.

## 2. Verification and docs
- [x] 2.1 AGENTS.md UI section: theme switch, sidebar follows the theme; the unused `.sidebar-ink` class removed. Verify: text matches the code.
- [x] 2.2 Full checks: backoffice lint, `tsc --noEmit`, `vitest run`, `openspec validate add-theme-switch`. Verify: all green.
