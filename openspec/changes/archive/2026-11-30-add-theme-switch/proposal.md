## Why
Staff work long sessions and some prefer a dark screen; the app had dark colour tokens
(`.dark` in `packages/ui` globals.css) but no way to turn them on. The sidebar was also visually
cut off from the page (different colours, a hard edge). PRD 5.1 asks for one staff app with a
consistent shell, and following the user's system setting is the least surprising default.

This change documents work already built on this branch (the request came as UI iterations);
the plan follows the code, and the review gates (spec review, code review) still apply.

## What Changes
- **Theme switch**: Light, Dark or System, from a menu in the shell's top bar and on the sign-in
  page. A first visit follows the system setting; the choice is remembered in the browser.
- **Sidebar and sign-in page follow the theme**: light in the light theme, dark ink in the dark
  theme. The sign-in page shows the mark and name on every screen size, with the form floating in
  its own card on desktop.
- **One surface (visual)**: in the light theme the page and top bar share the sidebar's colour; a
  faint gold glow runs across the sidebar edge and through the top bar, and the WhiteBank mark
  shows faintly, tilted, at the bottom of the sidebar. In the light theme cards get a faint shadow,
  since they now sit on a white page. Visual only; no requirement covers it.
- **Breadcrumbs**: the top bar shows where the page sits ("Configuration › Users and roles",
  "My work › Applications › Details"), replacing the empty placeholder.

## Capabilities

### New Capabilities
- `backoffice-theme`: the colour theme the backoffice shows and how staff choose it.

### Modified Capabilities
- `backoffice-navigation`: adds the top bar's breadcrumbs.

## Impact
`apps/backoffice`: `next-themes` dependency (already used by `packages/ui`'s toaster);
`src/lib/theme/provider.tsx`; `src/components/theme-toggle.tsx`, `app-top-bar.tsx` (the shell's
top bar, extracted from the layout), `brand-backdrop.tsx`, `app-sidebar.tsx`, `nav-user.tsx`;
`src/app/layout.tsx`, `(shell)/layout.tsx`, `login/page.tsx`; `messages/en.json` (`theme.*`);
tests; `AGENTS.md` (UI theme notes). No API, database or permission change.

**Out of scope**: storing the theme per user on the server; high-contrast themes; theming the
Products and Decisioning number tiles differently in dark mode.
