## Context
`packages/ui` globals.css has light tokens on `:root`, dark tokens on `.dark`, and `.sidebar-ink`
(ink sidebar colours). `next-themes` is already a dependency of `packages/ui` (the toaster reads
it). The shell layout renders the sidebar, a top bar and the page; `/login` has a brand panel.

## Goals / Non-Goals
- Goal: light / dark / system with a remembered choice; the sidebar and sign-in panel follow.
- Non-goal: a server-stored preference; new colour tokens.

## Decisions
### 1. next-themes, class strategy
`ThemeProvider` (`src/lib/theme/provider.tsx`, client) wraps the root layout with
`attribute="class"`, `defaultTheme="system"`, `enableSystem`, `disableTransitionOnChange`. It sets
`dark` on `<html>` before hydration (hence `suppressHydrationWarning` on `<html>`) and keeps the
choice in localStorage (`theme`). No server work, so pages stay as they are.

### 2. The switch
`ThemeToggle`: a ghost icon button (sun / moon, by the shown theme) opening a shadcn
DropdownMenu with a radio group Light, Dark, System (`theme.*` messages). Rendered by
`AppTopBar` (the top bar, extracted from `(shell)/layout.tsx` so it can be tested) and at the
top-right of the sign-in form column.

### 3. Sidebar and sign-in panel
`<html>` no longer carries `sidebar-ink`, so the sidebar takes `:root` (white) or `.dark` (ink)
tokens; nothing else uses `.sidebar-ink`, so the class is deleted from globals.css. The sign-in page's surface is `bg-muted` (pale slate) in light and `bg-background` (ink)
in dark. The user avatar uses the gold sidebar
primary, readable on both.

### 4. One surface (visual, not specified)
The page (`SidebarInset`) and the top bar use `bg-sidebar`. `BrandBackdrop` draws a gold glow at
one screen position in three places (sidebar, top bar, page), so it runs across the sidebar edge;
the tilted, faint mark sits in the sidebar only. The top bar's bottom line is a `::after` layer so
the glow does not cover it.
On the sign-in page the whole page is the brand surface. Desktop: the mark and name on the left,
the form floating on the right in a compact raised card (`bg-card`), and `LoginBackdrop` (a glow
behind the card's top, a fainter one top left, and a faint mark tilted 45° in the bottom-left
corner). Phones and tablets: the mark and name with a soft glow above the form.

### 5. Breadcrumbs
`breadcrumbFor(pathname)` in `config/navigation.ts` (pure): Dashboard for `/`; else the menu item
with the longest href that equals or prefixes the path, its section, and `detail` when the path is
deeper. `AppTopBar` renders it with the shadcn Breadcrumb (section text from tablet width up; the
item a link only when `detail`; "Details" last). Labels reuse `nav.*`; `shell.breadcrumb.*` adds
the landmark label and "Details". The full menu is used (not the permission-filtered one): the page
itself already decided the user may see it.

### 6. Card shadow
Hand-built card surfaces (`rounded-xl border bg-card`) gain `shadow-xs`, so cards lift off the
white light-theme page; on ink the shadow is barely visible, which is fine.

## Risks / Trade-offs
- [Cards on a white page in light mode] → a faint shadow (design 6) plus the border.
- [Primary-coloured tiles invert in dark mode] → shadcn convention; noted out of scope.

## Migration Plan
None.

## Open Questions
None.
