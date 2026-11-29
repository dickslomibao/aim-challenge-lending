import type { LucideIcon } from "lucide-react";

import type messages from "../../messages/en.json";
import type { PermissionKey } from "../lib/session/permissions";

type Nav = (typeof messages)["nav"];
export type NavGroupKey = keyof Nav["groups"];
export type NavSectionKey = keyof Nav["sections"];
export type NavItemKey = keyof Nav["items"];
export type NavShortcutKey = keyof Nav["shortcuts"];
import {
  BarChart3Icon,
  CircleCheckIcon,
  FilePlusIcon,
  InboxIcon,
  LayoutDashboardIcon,
  BriefcaseIcon,
  LandmarkIcon,
  Settings2Icon,
  ShieldCheckIcon,
} from "lucide-react";

/**
 * Sidebar navigation in the sidebar-07 shape:
 *   group (label)  >  section (collapsible, icon)  >  items (sub-links under a line)
 * Sections follow the prototype / PRD navigation groups (PRD 5.1). Only built screens are
 * listed; add an item when its page lands.
 * Labels: `nav.groups.*`, `nav.sections.*`, `nav.items.*` in messages/<locale>.json.
 * Each item names the permission its page checks before loading data (`can(session, ...)` in
 * page.tsx), so a shown link never lands on "no access" (spec "backoffice-navigation").
 * Hiding is UX only: every page and API call checks access itself.
 */
// Keys are typed against messages/en.json: a key with no message fails the type check.
export type NavItem = { key: NavItemKey; href: string; permission: PermissionKey };
export type NavSection = { key: NavSectionKey; icon: LucideIcon; items: NavItem[] };
export type NavGroup = { key: Exclude<NavGroupKey, "shortcuts">; sections: NavSection[] };

/**
 * Dashboard: standalone item above the groups and the home page. It is ALWAYS shown, for
 * every role, and needs no permission: it is each user's core analytics of their own work.
 * The page is the same for everyone; its content (widgets, numbers) is filtered by the
 * user's permissions, and the API returns only data that user may see.
 */
export const dashboard: Omit<NavItem, "permission"> & { icon: LucideIcon } = {
  key: "dashboard",
  href: "/",
  icon: LayoutDashboardIcon,
};

export const navigation: NavGroup[] = [
  {
    key: "operations",
    sections: [
      {
        key: "myWork",
        icon: BriefcaseIcon,
        items: [
          // Applications lists every case; New application is a button on that page.
          { key: "applications", href: "/applications", permission: "application.view" },
          { key: "workQueues", href: "/work/queues", permission: "application.view" },
          { key: "approvals", href: "/work/approvals", permission: "application.view" },
        ],
      },
      {
        key: "closing",
        icon: LandmarkIcon,
        items: [
          { key: "booking", href: "/closing/booking", permission: "application.view" },
          { key: "disbursements", href: "/closing/disbursements", permission: "application.view" },
          { key: "bookingExceptions", href: "/closing/exceptions", permission: "application.view" },
        ],
      },
    ],
  },
  {
    key: "oversight",
    sections: [
      {
        key: "reports",
        icon: BarChart3Icon,
        items: [
          {
            key: "originationFunnel",
            href: "/reports/origination-funnel",
            permission: "reports.view",
          },
        ],
      },
      {
        key: "compliance",
        icon: ShieldCheckIcon,
        items: [{ key: "auditLog", href: "/compliance/audit-log", permission: "audit.view" }],
      },
    ],
  },
  {
    key: "administration",
    sections: [
      {
        key: "configuration",
        icon: Settings2Icon,
        items: [
          { key: "products", href: "/configuration/products", permission: "products.view" },
          {
            key: "decisioning",
            href: "/configuration/decisioning",
            permission: "decisioning.view",
          },
          { key: "usersRoles", href: "/configuration/users-roles", permission: "users.view" },
          {
            key: "simulatedServices",
            href: "/configuration/simulated-services",
            permission: "simulators.manage",
          },
        ],
      },
    ],
  },
];

/**
 * Shortcuts group (sidebar-07 "Projects" style): flat quick links below the sections.
 * Hidden when the sidebar is collapsed to icons. Labels: `nav.shortcuts.*`.
 * Static for now; can become per-role or per-user later.
 */
export type NavShortcut = {
  key: NavShortcutKey;
  href: string;
  icon: LucideIcon;
  /** The permission of the action the shortcut starts. */
  permission: PermissionKey;
};

export const shortcuts: NavShortcut[] = [
  // NavShortcuts opens the shell's New application sheet in place; the href is only the fallback.
  {
    key: "newApplication",
    href: "/applications?new=1",
    icon: FilePlusIcon,
    permission: "application.create",
  },
  { key: "myQueue", href: "/work/queues", icon: InboxIcon, permission: "referral.review" },
  {
    key: "pendingApprovals",
    href: "/work/approvals",
    icon: CircleCheckIcon,
    permission: "application.approve",
  },
];

/**
 * The navigation this user may see: items whose permission they hold, sections with at least one
 * item, groups with at least one section (spec "Links follow permissions"). Dashboard is separate
 * and always shown.
 */
export function visibleNavigation(permissions: readonly string[]): NavGroup[] {
  return navigation
    .map((group) => ({
      ...group,
      sections: group.sections
        .map((section) => ({
          ...section,
          items: section.items.filter((item) => permissions.includes(item.permission)),
        }))
        .filter((section) => section.items.length > 0),
    }))
    .filter((group) => group.sections.length > 0);
}

/** The shortcuts this user can use (spec "Shortcuts follow permissions"). */
export function visibleShortcuts(permissions: readonly string[]): NavShortcut[] {
  return shortcuts.filter((s) => permissions.includes(s.permission));
}

/** Where a page sits in the navigation, for the top bar's breadcrumb. */
export type Breadcrumb =
  { kind: "dashboard" } | { kind: "page"; section: NavSectionKey; item: NavItem; detail: boolean };

/**
 * The breadcrumb for a path (spec "Breadcrumbs"): Dashboard for `/`; otherwise the section and
 * the menu item whose page holds the path (the longest matching href), plus "Details" for a page
 * under it (a case, a product). Null for paths outside the menu.
 */
export function breadcrumbFor(pathname: string): Breadcrumb | null {
  if (pathname === "/") return { kind: "dashboard" };
  let best: { section: NavSectionKey; item: NavItem } | null = null;
  for (const group of navigation)
    for (const section of group.sections)
      for (const item of section.items)
        if (
          (pathname === item.href || pathname.startsWith(`${item.href}/`)) &&
          item.href.length > (best?.item.href.length ?? 0)
        )
          best = { section: section.key, item };
  return best ? { kind: "page", ...best, detail: pathname !== best.item.href } : null;
}
