import type { LucideIcon } from "lucide-react";

import type messages from "../../messages/en.json";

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
 * Sections follow the prototype / PRD navigation groups (PRD 5.1). Only MVP-relevant
 * items are listed; add more from the prototype as features land.
 * Labels: `nav.groups.*`, `nav.sections.*`, `nav.items.*` in messages/<locale>.json.
 * Role-based filtering is added with auth; the API enforces access either way.
 */
// Keys are typed against messages/en.json: a key with no message fails the type check.
export type NavItem = { key: NavItemKey; href: string };
export type NavSection = { key: NavSectionKey; icon: LucideIcon; items: NavItem[] };
export type NavGroup = { key: Exclude<NavGroupKey, "shortcuts">; sections: NavSection[] };

/**
 * Dashboard: standalone item above the groups and the home page. It is ALWAYS shown, for
 * every role, and needs no permission: it is each user's core analytics of their own work.
 * The page is the same for everyone; its content (widgets, numbers) is filtered by the
 * user's permissions, and the API returns only data that user may see.
 */
export const dashboard: NavItem & { icon: LucideIcon } = {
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
          { key: "applications", href: "/applications" },
          { key: "workQueues", href: "/work/queues" },
          { key: "approvals", href: "/work/approvals" },
        ],
      },
      {
        key: "closing",
        icon: LandmarkIcon,
        items: [
          { key: "booking", href: "/closing/booking" },
          { key: "disbursements", href: "/closing/disbursements" },
          { key: "bookingExceptions", href: "/closing/exceptions" },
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
        items: [{ key: "originationFunnel", href: "/reports/origination-funnel" }],
      },
      {
        key: "compliance",
        icon: ShieldCheckIcon,
        items: [{ key: "auditLog", href: "/compliance/audit-log" }],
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
          { key: "products", href: "/configuration/products" },
          { key: "approvalMatrix", href: "/configuration/approval-matrix" },
          { key: "decisioning", href: "/configuration/decisioning" },
          { key: "usersRoles", href: "/configuration/users-roles" },
          { key: "tenantSettings", href: "/configuration/tenant-settings" },
          { key: "simulatedServices", href: "/configuration/simulated-services" },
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
export type NavShortcut = { key: NavShortcutKey; href: string; icon: LucideIcon };

export const shortcuts: NavShortcut[] = [
  // NavShortcuts opens the shell's New application sheet in place; the href is only the fallback.
  { key: "newApplication", href: "/applications?new=1", icon: FilePlusIcon },
  { key: "myQueue", href: "/work/queues", icon: InboxIcon },
  { key: "pendingApprovals", href: "/work/approvals", icon: CircleCheckIcon },
];
